// 用 Firebase 官方模擬器測玩家標籤的安全規則（firebase/firestore.rules）。只在這台暫時的機器上跑，不會連到真正的資料庫。
import { spawnSync } from 'node:child_process';
// 新版工具需要 Java 25；機器上沒有的話改用支援 Java 21 的舊版
const new25 = process.env.JAVA_HOME_25_X64;
const java = new25 || process.env.JAVA_HOME_21_X64 || process.env.JAVA_HOME || '';
const tool = new25 ? 'firebase-tools@latest' : 'firebase-tools@14';
console.log(`使用 ${tool}，Java：${java}`);
const env = { ...process.env, CI: '1', FIREBASE_CLI_DISABLE_UPDATE_CHECK: '1', ...(java ? { JAVA_HOME: java, PATH: `${java}/bin:${process.env.PATH}` } : {}) };
const r = spawnSync('npx', ['-y', tool, 'emulators:exec', '--project', 'demo-ssshop', '--config', 'firebase/firebase.json', '--only', 'auth,firestore', `node ${process.cwd()}/scripts/test/tags-live.mjs`], { stdio: 'inherit', env });
process.exit(r.status ?? 1);
