import officeManifest from '../manifest';
export function GET(){
  return Response.json(officeManifest(),{headers:{'Content-Type':'application/manifest+json'}});
}
