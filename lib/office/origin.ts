/**
 * NextURL can normalize a loopback IP to localhost. The Host header retains
 * the actual host and port the browser contacted. Never accept a second origin
 * just because both names resolve to the same machine.
 */
export function sameOfficeOrigin(req:{headers:Headers;nextUrl:{protocol:string;host:string}}) {
  const incoming=req.headers.get('origin');
  const host=req.headers.get('host')??req.nextUrl.host;
  const scheme=req.nextUrl.protocol;
  return (scheme==='https:'||scheme==='http:') && incoming===scheme+'//'+host;
}
