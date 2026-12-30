'use client';
import type {Config} from './config';
import {fit} from './homework';
import {createClient} from './supabase/browser';

const bucket = 'study-work';
const maxBytes = 4 * 1024 * 1024;

/** 학생에게 그대로 보여 줘도 되는 안내 */
export class PhotoError extends Error {}

/** 줄이면서 다시 저장하므로 원본의 위치 정보와 파일 이름이 남지 않는다. */
export async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new PhotoError('사진을 열 수 없어요. 다시 찍거나 다른 사진을 골라 주세요.');
    }
    const {width, height} = fit(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext('2d');
    if (!pen) throw new PhotoError('사진을 줄이지 못했어요. 다시 시도해 주세요.');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, width, height);
    pen.drawImage(image, 0, 0, width, height);
    for (const quality of [.8, .6]) {
      const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', quality));
      if (blob && blob.size <= maxBytes) return blob;
    }
    throw new PhotoError('사진이 너무 커요. 풀이 부분만 다시 찍어 주세요.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function upload(config: Config, task: string, photo: Blob): Promise<string> {
  const client = createClient(config);
  const {data: {user}} = await client.auth.getUser();
  if (!user) throw new PhotoError('로그인이 풀렸어요. 학생 코드로 다시 들어와 주세요.');
  const path = `${user.id}/${task}/${crypto.randomUUID()}.jpg`;
  const {error} = await client.storage.from(bucket).upload(path, photo, {contentType: 'image/jpeg', cacheControl: '0', upsert: false});
  if (error) throw new PhotoError('사진을 올리지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
  return path;
}

/** 제출되지 않은 사진만 지워진다. 제출된 사진은 저장소 규칙이 막으므로 실패해도 넘어간다. */
export async function discard(config: Config, paths: string[]) {
  if (paths.length) await createClient(config).storage.from(bucket).remove(paths).catch(() => {});
}

export async function openPhoto(config: Config, path: string): Promise<Blob | null> {
  return (await createClient(config).storage.from(bucket).download(path)).data;
}
