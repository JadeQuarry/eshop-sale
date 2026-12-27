// 日文片假名是不是英文名的唸法（「モンスターハンターワイルズ」＝Monster Hunter Wilds）。
// 兩邊各自換成只剩子音的骨架，再比有多像；日文分不清的音（l 和 r、v 和 b、f 和 h……）歸成同一類。
const KANA = Object.fromEntries(
  Object.entries({
    k: 'カキクケコ', g: 'ガギグゲゴ', s: 'サシスセソザジズゼゾヂヅ', t: 'タチツテト', d: 'ダデド', n: 'ナニヌネノンマミムメモ',
    h: 'ハヒフヘホ', b: 'バビブベボヴ', p: 'パピプペポ', r: 'ラリルレロ',
  }).flatMap(([c, row]) => [...row].map((x) => [x, c])),
);
const squeeze = (s) => s.replace(/(.)\1+/g, '$1');

export const kanaSound = (s) =>
  squeeze([...String(s || '').normalize('NFKC').replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))].map((c) => KANA[c] || '').join(''));

export function latinSound(s) {
  const x = String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f™®©]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\bthe\b/g, 's').replace(/ght/g, 't').replace(/\bkn/g, 'n').replace(/\bwr/g, 'r').replace(/\bps/g, 's').replace(/mb\b/g, 'm').replace(/ph/g, 'h')
    .replace(/tch|ch/g, 't').replace(/sch|sh|th/g, 's').replace(/[ts]ion/g, 'sn').replace(/ck/g, 'k').replace(/qu?/g, 'k').replace(/x/g, 'ks')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/dg/g, 's').replace(/gh/g, 'g')
    .replace(/[jz]/g, 's').replace(/v/g, 'b').replace(/l/g, 'r').replace(/f/g, 'h').replace(/m/g, 'n');
  return squeeze(x.replace(/[aeiouwy ]+/g, ''));
}

// 兩串字的共同部分（順序一樣、中間可以隔開）佔多少
function alike(a, b) {
  if (!a || !b) return 0;
  let prev = new Array(b.length + 1).fill(0);
  for (const c of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) next[j] = c === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], next[j - 1]);
    prev = next;
  }
  return (2 * prev[b.length]) / (a.length + b.length);
}

// 0～1，越大越像。實際的名單上，同一款大多在 0.8 以上，亂湊的幾乎都在 0.7 以下
export function soundsLike(en, ja) {
  const a = latinSound(en);
  const b = kanaSound(ja);
  if (a.length < 2 || b.length < 2) return 0;
  const noR = (x) => squeeze(x.replace(/r/g, '')); // 英文字尾的 r 日文常常不唸（Monster＝モンスター）
  const s = alike(a, b);
  return Math.max(s, (s + alike(noR(a), noR(b))) / 2);
}
