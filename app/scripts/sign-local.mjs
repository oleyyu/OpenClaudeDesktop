import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import {execFileSync, spawnSync} from 'node:child_process';
import {DEFAULT_IDENTITY_NAME, chooseIdentity, isStableRequirement, parseFindIdentity} from './sign-identity.mjs';
const app=path.resolve(import.meta.dirname,'../../releases/OpenClaude Desktop-darwin-arm64/OpenClaude Desktop.app');
const bundleId='local.code-desktop';
// Local signing for this Mac build, not a notarized distribution signature. It signs with the fixed self-signed
// certificate from scripts/make-local-signing-cert.sh when the keychain has it, so the designated requirement — what
// macOS privacy grants (Accessibility / Device Control and Data Access, Screen Recording) are bound to — stays the same
// on every build; otherwise ad-hoc, whose requirement is the cdhash and changes with every build (see sign-identity.mjs).
// OPENCLAUDE_SIGN_IDENTITY picks another identity (name or SHA-1) or "-" for ad-hoc; OPENCLAUDE_SIGN_KEYCHAIN limits the
// lookup and codesign to one keychain file.
const keychain=process.env.OPENCLAUDE_SIGN_KEYCHAIN||null;
const listing=execFileSync('security',['find-identity','-p','codesigning',...(keychain?[keychain]:[])],{encoding:'utf8',stdio:['ignore','pipe','inherit']});
const choice=chooseIdentity(parseFindIdentity(listing),process.env.OPENCLAUDE_SIGN_IDENTITY);
if(choice.mode==='error'){console.error(`sign-local: ${choice.reason}`);process.exit(1);}
if(choice.mode==='adhoc')console.warn([
  `sign-local: ${choice.reason} Signing ad-hoc.`,
  '  An ad-hoc build is a new app to macOS privacy settings: Accessibility (Device Control and Data Access) and Screen',
  '  Recording must be granted again after installing it (remove the app from the list and add it back).',
  `  To keep those grants across builds, create the "${DEFAULT_IDENTITY_NAME}" certificate once:`,
  '    sh app/scripts/make-local-signing-cert.sh',
].join('\n'));
else console.log(`sign-local: signing with "${choice.name}" (${choice.sign}).`);
// Ad-hoc signatures carry no timestamp; for a certificate, skip the timestamp server so signing never needs the network.
const sign=['--force','--sign',choice.sign,...(choice.mode==='identity'?['--timestamp=none']:[]),...(keychain?['--keychain',keychain]:[])];
// The native files live unpacked beside app.asar — node-pty's pty.node and spawn-helper, computer use's
// computer_use.node and (when one is built) its app-cu-helper; codesign --deep only seals them as resources, so they
// are signed first, then the bundle seals their signed bytes.
const unpacked=path.join(app,'Contents/Resources/app.asar.unpacked');
const native=[];
const walk=(dir)=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(entry.isFile()&&(entry.name.endsWith('.node')||entry.name==='spawn-helper'||entry.name==='app-cu-helper'))native.push(file);}};
if(fs.existsSync(unpacked))walk(unpacked);
for(const file of native)execFileSync('codesign',[...sign,file],{stdio:'inherit'});
// The Swift VM uses the macOS main run loop, as in the installed Claude app.
// Give the main host virtualization access; renderer helpers do not receive it.
const frameworks=path.join(app,'Contents/Frameworks');
for(const helper of [app, ...fs.readdirSync(frameworks).filter(name=>name.endsWith('Helper (Plugin).app')).map(name=>path.join(frameworks,name))]){
  const xml=execFileSync('codesign',['-d','--entitlements','-','--xml',helper],{stdio:['ignore','pipe','ignore']});
  const entitlements=xml.length ? JSON.parse(execFileSync('plutil',['-convert','json','-o','-','--','-'],{input:xml,stdio:['pipe','pipe','inherit']})) : {};
  entitlements['com.apple.security.cs.allow-jit']=true;
  entitlements['com.apple.security.cs.allow-unsigned-executable-memory']=true;
  entitlements['com.apple.security.cs.disable-library-validation']=true;
  entitlements['com.apple.security.virtualization']=true;
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'openclaude-entitlements-'));
  try {
    const file=path.join(temp,'helper.plist');
    fs.writeFileSync(file,execFileSync('plutil',['-convert','xml1','-o','-','--','-'],{input:JSON.stringify(entitlements),stdio:['pipe','pipe','inherit']}));
    execFileSync('codesign',[...sign,'--entitlements',file,helper],{stdio:'inherit'});
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
}
execFileSync('codesign',[...sign,'--deep','--preserve-metadata=entitlements',app],{stdio:'inherit'});
execFileSync('codesign',['--verify','--deep','--strict',app],{stdio:'inherit'});
// `codesign -d -r-` prints the requirement on stdout on current macOS and on stderr on older ones; an implicit
// (ad-hoc) requirement is printed as a comment, `# designated => cdhash …`.
const shown=spawnSync('codesign',['-d','-r-',app],{encoding:'utf8'});
const designated=`${shown.stdout}\n${shown.stderr}`.split('\n').map(line=>line.replace(/^#\s*/,'')).find(line=>line.startsWith('designated =>'))||'(none)';
console.log(`sign-local: ${designated}`);
if(choice.mode==='identity'){
  if(!isStableRequirement(designated,bundleId)){console.error('sign-local: the designated requirement is not identifier + certificate; privacy grants would not survive the next build.');process.exit(1);}
  console.log('Local signature verified; the designated requirement stays the same across builds.');
} else console.log('Local ad-hoc signature verified.');
