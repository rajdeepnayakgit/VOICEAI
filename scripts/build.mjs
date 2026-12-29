// Only the public static client is deployed to GitHub Pages. Backend source,
// benchmark audio/model caches, credentials and raw test files are excluded.
import {cp,mkdir,rm,copyFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const target=new URL('_site/',root);
await rm(target,{recursive:true,force:true}); await mkdir(target,{recursive:true});
await copyFile(new URL('index.html',root),new URL('index.html',target));
await cp(new URL('voice/',root),new URL('voice/',target),{recursive:true,filter:source=>!source.endsWith('.test.mjs')&&!source.endsWith('.test.js')&&!source.endsWith('.test.cjs')});
await copyFile(new URL('VOICEAI_GitHub_Source.zip',root),new URL('VOICEAI_GitHub_Source.zip',target));
