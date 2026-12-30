import type {PushSubscription} from 'web-push';

export type Target = PushSubscription & {kind: string};
export type Report = {sent: number; gone: string[]; failed: string[]};

const statusOf = (error: unknown) => (error as {statusCode?: number} | null)?.statusCode;

/** 한 기기의 실패가 다른 기기를 막지 않는다. 404·410은 없어진 구독이고, 잠깐의 오류는 한 번만 다시 보낸다. */
export async function deliver(targets: Target[], send: (target: Target) => Promise<unknown>, wait = 1000): Promise<Report> {
  const report: Report = {sent: 0, gone: [], failed: []};
  await Promise.all(targets.map(async target => {
    for (let last = false; ; last = true) {
      try {
        await send(target);
        report.sent += 1;
        return;
      } catch (error) {
        const status = statusOf(error);
        if (status === 404 || status === 410) return void report.gone.push(target.endpoint);
        const brief = status === undefined || status === 429 || status >= 500;
        if (last || !brief) return void report.failed.push(`${target.kind} ${status ?? '보내지 못함'}`);
        await new Promise(done => setTimeout(done, wait));
      }
    }
  }));
  report.gone = [...new Set(report.gone)];
  return report;
}
