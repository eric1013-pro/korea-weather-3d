/** THRE3RIC ID 붙이기. 게임 파일은 고치지 않고, 게임이 내놓은 저장 칸(G.store)에 이어 붙인다.
 *
 *  - 게임은 늘 이 기기(kw365.*)에 먼저 저장한다. ID 파일을 받지 못해도 게임은 그대로 된다.
 *  - 저장할 때마다 같은 것을 ID 칸에도 넣는다. 연결하지 않았으면 그 칸은 이 기기에만 있다.
 *  - 다른 기기의 기록은 제목 화면에서만 가져온다. 하루를 보내는 도중에 바뀌지 않게.
 *  - 진행이 갈라졌으면 합치지 않고 고르게 한다. 하루하루 이어지는 게임이라 섞을 수 없다. */
const T3 = 'https://eric1013-pro.github.io/thre3ric-id/v1/t3id.js';
const KEYS = ['save', 'settings', 'meta'], OWNER = 'kw365.owner';

const until = ok => new Promise(done => { const look = () => ok() ? done() : setTimeout(look, 150); look(); });
const read = k => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장이 막힌 브라우저 */ } };

/** 이 게임의 지금 기록 */
const take = G => Object.fromEntries(KEYS.map(k => [k, G.store.get(k)]).filter(([, v]) => v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** 고르는 창에 적을 말 */
const describe = G => d => {
  const s = d.save; if (!s?.started) return { title: '아직 시작하지 않음', detail: '설정만 있어요' };
  const day = G.game?.DAYS?.[s.day - 1]?.name, t = new Date(s.t), min = Math.round((s.playtime || 0) / 60);
  return { title: `${s.year > 1 ? `${s.year}년차 ` : ''}${s.day}일째${day ? ' ' + day : ''}`, detail: `${t.getMonth() + 1}월 ${t.getDate()}일에 함${min ? `, ${min >= 60 ? `${Math.floor(min / 60)}시간 ` : ''}${min % 60}분 살아남음` : ''}` };
};

const start = async () => {
  await until(() => window.G?.store && G.ready && G.state === 'title');
  const { store, bus } = G, t3 = await import(window.KW_T3 ?? T3), title = () => G.state === 'title';
  let owner, has = false, busy = null, again = false, quiet = false;

  /* 게임이 저장하거나 지우면 ID 칸에도 넣는다 */
  const push = () => { if (quiet || owner === undefined) return; const d = take(G); if (!has && !d.save?.started) return; has = true; t3.save.put(d).catch(e => { if (e?.code !== 'stale') console.error('THRE3RIC ID', e); again = true; }); };
  for (const name of ['set', 'del']) { const was = store[name].bind(store); store[name] = (k, v) => { was(k, v); if (KEYS.includes(k)) push(); }; }

  /** 제목 화면의 '이어하기'와 '계정에 저장'을 지금 기록에 맞춘다. 게임이 기록을 지웠을 때와 조작하는 기기가 바뀌었을 때 스스로 다시 그리는 것을 그대로 쓴다 */
  const redraw = () => { bus.emit('game:load', { s: G.game?.s, cloud: true }); bus.emit('save:wiped'); bus.emit('device'); };
  /** 이 기기의 기록을 d 로 바꾼다. 제목 화면에서만 부른다 */
  const put = d => {
    if (same(take(G), d)) return; quiet = true;
    try {
      if (!d.save && G.game?.s?.started) { store.del('save'); G.game.wipe?.(); }
      for (const k of KEYS) if (d[k]) { store._set(k, JSON.stringify(d[k])); store.onCloud?.(k, d[k]); } else store.del(k);
    } finally { quiet = false; }
  };
  /** 지금 주인의 기록에 맞춘다 */
  const sync = async () => {
    const uid = t3.me?.uid ?? 'guest', d = await t3.save.get(), mine = take(G), ours = (read(OWNER) ?? 'guest') === uid;
    if (!title() || (t3.me?.uid ?? 'guest') !== uid) { again = true; return; }
    owner = uid; has = !!d; again = false;
    if (ours && mine.save?.started && (!d || (mine.save.t || 0) > (d.save?.t || 0))) push(); /* 처음이거나, ID 파일을 받지 못한 동안 더 했다 */
    else if (d) put(d); else if (!ours) put({}); /* 앞 사람의 기록은 다음 사람에게 보이지 않는다 */
    write(OWNER, uid); store.status = t3.me ? 'cloud' : 'local'; redraw();
  };
  const line = () => busy ??= sync().catch(e => console.error('THRE3RIC ID', e)).finally(() => { busy = null; if (again && title()) { again = false; line(); } });

  /* 제목 화면이 열릴 때마다 오른쪽 위에 버튼을 놓는다 */
  const place = () => { const tt = document.querySelector('.tt'); if (!tt || tt.querySelector('.kw-id')) return; const box = document.createElement('div'); box.className = 'kw-id'; tt.append(box); t3.button(box, { look: 'blue', fixed: true }); };
  bus.on('state', ({ to }) => { if (to === 'title') setTimeout(() => { place(); line(); }, 60); });
  t3.onChange(() => { if (title()) line(); else again = true; });

  await t3.init({ work: 'weather', theme: 'light', note: ['살아남은 하루를 지켜 드려요', '휴대폰을 바꿔도 지난 절기가 그대로예요.\n다른 THRE3RIC 작품에서도 써요.'], describe: describe(G) });
  place(); await line();
};
start().catch(e => console.error('THRE3RIC ID', e)); /* 게임은 그대로 이어진다 */
