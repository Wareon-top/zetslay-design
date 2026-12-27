// Run the existing installer tests against their temporary site, including on Git for Windows.
import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const base = fileURLToPath(new URL('../', import.meta.url));

export function testUpdater(script, env) {
  const temp=dirname(env.ZETSLAY_SITE_DIR);
  const bin=join(temp,'bin');
  if (env.ZETSLAY_SITE_DIR!==join(temp,'site') || env.ZETSLAY_BACKUP_DIR!==join(temp,'backups') ||
      !existsSync(join(bin,'git')) || !existsSync(join(bin,'mv'))) throw Error('Missing local updater fixture');
  delete env.NODE_TEST_CONTEXT;
  if (process.platform !== 'win32') {
    return spawnSync('bash',[join(base,script)],{encoding:'utf8',env:{...env,PATH:bin+':'+process.env.PATH}});
  }
  const bash=process.env.GIT_BASH_EXE || join(process.env.ProgramFiles,'Git','bin','bash.exe');
  const posix=p=>p.replaceAll('\\','/').replace(/^([A-Z]):/i,(_,d)=>'/'+d.toLowerCase());
  // Windows paths in a shebang can contain spaces. Invoke each stub with Node explicitly.
  for(const name of ['git','mv','node']){
    const stub=join(bin,name);
    if(!existsSync(stub))continue;
    writeFileSync(stub+'.mjs',readFileSync(stub,'utf8').replace(/^#![^\n]*\n/,''));
    writeFileSync(stub,'#!/bin/bash\nexec "$TEST_NODE" "$0.mjs" "$@"\n');
  }
  const copy=join(temp,'fixture.sh');
  writeFileSync(copy,[
    'set -eu',
    'export PATH="$TEST_BIN:$PATH"',
    '[[ "$(command -v git)" == "$TEST_BIN/git" && "$(command -v mv)" == "$TEST_BIN/mv" ]] || exit 98',
    'command -v node >/dev/null || exit 99',
    readFileSync(join(base,script),'utf8').replaceAll('\r\n','\n')
  ].join('\n'));
  return spawnSync(bash,['--noprofile','--norc',posix(copy)],{
    encoding:'utf8',cwd:temp,env:{...env,TEST_NODE:posix(process.execPath),TEST_BIN:posix(bin),
      ZETSLAY_SITE_DIR:posix(env.ZETSLAY_SITE_DIR),ZETSLAY_BACKUP_DIR:posix(env.ZETSLAY_BACKUP_DIR),
      PYTHONUTF8:'1',BASH_ENV:''}
  });
}
